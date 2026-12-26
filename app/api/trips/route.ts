import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "../../../db";
import { travelStates } from "../../../db/schema";
import { backupSchema, MAX_BACKUP_BYTES } from "../../../lib/travel";
import { and, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
const response = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
const identityChanged = () => response({ code: "identity_changed", error: "Tài khoản đăng nhập đã thay đổi hoặc trang đang dùng phiên cũ. Hãy xuất bản nháp rồi làm mới trang bằng trình duyệt để tiếp tục; dữ liệu chưa bị ghi đè." }, 403);

class PayloadTooLargeError extends Error {}

function isCrossSiteRequest(request: Request): boolean {
  return (request.headers.get("sec-fetch-site") ?? "").trim().toLowerCase() === "cross-site";
}

function isJsonContentType(request: Request): boolean {
  const raw = request.headers.get("content-type") ?? "";
  return raw.split(";", 1)[0].trim().toLowerCase() === "application/json";
}

async function readTextWithByteLimit(request: Request, maxBytes: number): Promise<string> {
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    const length = Number(declared);
    if (Number.isFinite(length) && length > maxBytes) throw new PayloadTooLargeError();
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let totalBytes = 0;
  let result = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new PayloadTooLargeError();
      }
      result += decoder.decode(value, { stream: true });
    }
    result += decoder.decode();
    return result;
  } finally {
    reader.releaseLock();
  }
}

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return response({ error: "Vui lòng đăng nhập để lưu chuyến đi." }, 401);
  if (isCrossSiteRequest(request)) return response({ error: "Yêu cầu không hợp lệ." }, 403);
  if (request.headers.get("x-expected-user-id") !== user.userId) return identityChanged();
  try {
    const rows = await getDb().select().from(travelStates).where(eq(travelStates.userId, user.userId)).limit(1);
    const row = rows[0];
    return response({ trips: row ? JSON.parse(row.payload) : null, revision: row?.revision ?? 0 });
  } catch {
    return response({ error: "Chưa đọc được dữ liệu. Vui lòng thử lại." }, 503);
  }
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return response({ error: "Vui lòng đăng nhập để lưu chuyến đi." }, 401);
  if (request.headers.get("x-expected-user-id") !== user.userId) return identityChanged();
  if (isCrossSiteRequest(request)) return response({ error: "Yêu cầu không hợp lệ." }, 403);
  const origin = request.headers.get("origin");
  if (origin) {
    const reqUrl = new URL(request.url);
    const fwdProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const fwdHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host")?.trim();
    const expectedOrigin = fwdHost ? `${fwdProto || reqUrl.protocol.replace(/:$/, "")}://${fwdHost}` : reqUrl.origin;
    if (origin !== reqUrl.origin && origin !== expectedOrigin) return response({ error: "Yêu cầu không hợp lệ." }, 403);
  }
  if (!isJsonContentType(request)) return response({ error: "Định dạng dữ liệu phải là application/json." }, 415);
  try {
    const raw = await readTextWithByteLimit(request, MAX_BACKUP_BYTES);
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Dữ liệu phải là một đối tượng JSON." }, 400);
    const parsed = backupSchema.safeParse({ version: 1, trips: body.trips });
    if (!parsed.success || !Number.isSafeInteger(body.revision) || body.revision < 0) return response({ error: "Dữ liệu chuyến đi không hợp lệ." }, 400);
    const db = getDb();
    const values = { payload: JSON.stringify(parsed.data.trips), revision: body.revision + 1, updatedAt: new Date().toISOString() };
    const result = body.revision === 0
      ? await db.insert(travelStates).values({ userId: user.userId, ...values }).onConflictDoNothing().returning({ revision: travelStates.revision })
      : await db.update(travelStates).set(values).where(and(eq(travelStates.userId, user.userId), eq(travelStates.revision, body.revision))).returning({ revision: travelStates.revision });
    if (!result.length) return response({ error: "Có thay đổi mới trên thiết bị khác. Hãy tải bản sao trước khi nạp lại." }, 409);
    return response({ revision: result[0].revision });
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return response({ error: "Dữ liệu quá lớn." }, 413);
    if (error instanceof SyntaxError || error instanceof TypeError) return response({ error: "Tệp JSON hoặc mã hóa UTF-8 không hợp lệ." }, 400);
    return response({ error: "Chưa lưu được dữ liệu. Bản nháp vẫn ở thiết bị này." }, 503);
  }
}
