import { doc, onSnapshot, runTransaction, type Firestore } from "firebase/firestore";
import type { Auth } from "firebase/auth";
import { backupSchema, type Trip } from "../lib/travel";

// Limit by UTF-16 units. Each piece encodes to at most 720 KB in UTF-8.
const chunkSize = 240_000;
export function splitTrips(trips: Trip[]): string[] {
  const json = JSON.stringify(trips);
  const parts = [];
  for (let start = 0; start < json.length;) {
    let end = Math.min(start + chunkSize, json.length);
    const last = json.charCodeAt(end - 1);
    if (end < json.length && last >= 0xd800 && last <= 0xdbff) end--;
    parts.push(json.slice(start, end));
    start = end;
  }
  return parts;
}

export function accountStore(db: Firestore, auth: Auth, uid: string) {
  const record = (id: string) => doc(db, "users", uid, "planner", id);
  const head = record("current");
  const fetcher: typeof fetch = async (_url, init = {}) => {
    if (auth.currentUser?.uid !== uid || new Headers(init.headers).get("X-Expected-User-Id") !== uid)
      return Response.json({code:"identity_changed",error:"Tài khoản Google đã thay đổi. Hãy mở lại lịch của bạn."}, {status:403});
    let edit: { trips: Trip[]; revision: number } | null = null;
    let chunks: string[] = [];
    if (init.method === "PUT") {
      try {
        const parsedBody: unknown = JSON.parse(String(init.body ?? ""));
        if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
          return Response.json({ error: "Dữ liệu phải là một đối tượng JSON." }, { status: 400 });
        }
        const payload = parsedBody as Record<string, unknown>;
        if (typeof payload.revision !== "number" || !Number.isSafeInteger(payload.revision) || payload.revision < 0) {
          return Response.json({ error: "Phiên bản dữ liệu không hợp lệ." }, { status: 400 });
        }
        const validated = backupSchema.parse({ version: 1, trips: payload.trips });
        edit = { trips: validated.trips, revision: payload.revision };
        chunks = splitTrips(validated.trips);
      } catch (error) {
        const message = error instanceof SyntaxError ? "Tệp JSON không hợp lệ." : "Dữ liệu chuyến đi không hợp lệ.";
        return Response.json({ error: message }, { status: 400 });
      }
    }
    try {
      return await runTransaction(db, async tx => {
        init.signal?.throwIfAborted();
        const snapshot = await tx.get(head);
        const revision = snapshot.exists() ? snapshot.get("revision") : 0;
        const count = snapshot.exists() ? snapshot.get("parts") : 0;
        if (!Number.isSafeInteger(revision) || revision < 0 || !Number.isInteger(count) ||
            count < (snapshot.exists() ? 1 : 0) || count > 8) throw Error("Bản lưu Firebase chưa hợp lệ.");
        if (!edit) {
          const parts = await Promise.all(Array.from({length:count}, (_, i) => tx.get(record("part-"+i))));
          const json = parts.map(p => {
            if (p.get("revision") !== revision || typeof p.get("payload") !== "string")
              throw Error("Bản lưu Firebase thiếu dữ liệu.");
            return p.get("payload") as string;
          }).join("");
          return Response.json({revision, trips:count ? JSON.parse(json) : []});
        }
        if (edit.revision !== revision) return Response.json({error:"Lịch đã thay đổi trên thiết bị khác."},{status:409});
        if (auth.currentUser?.uid !== uid) throw Error("Tài khoản Google đã thay đổi.");
        init.signal?.throwIfAborted();
        const next = revision + 1;
        tx.set(head, { revision:next, parts:chunks.length });
        chunks.forEach((payload, i) => tx.set(record("part-"+i), { revision:next, payload }));
        for (let i=chunks.length;i<count;i++) tx.delete(record("part-"+i));
        return Response.json({ revision:next });
      });
    } catch (error) {
      if (init.signal?.aborted) throw error;
      return Response.json({error:"Chưa kết nối được Firestore. Bản nháp được giữ trên thiết bị."},{status:503});
    }
  };
  const watchRevision = (notify: (revision:number)=>void) => onSnapshot(head, snapshot => {
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites && snapshot.exists())
      notify(snapshot.get("revision"));
  }, () => { /* The controller's read/write path reports connection errors and retries. */ });
  return { fetcher, watchRevision };
}
