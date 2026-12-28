import { normalizeIncomingPayload } from "@/src/lib/live-bridge";
import { isAuthorizedLiveRequest } from "@/src/lib/live-auth";

export const runtime = "edge";

/**
 * Endpoint desacoplado para recibir eventos externos (webhook de bot propio o proxy de TikFinity).
 * Si `LIVE_BRIDGE_SECRET` está configurado en el servidor (Cloudflare Pages secret),
 * exige coincidencia en `x-live-secret` o `Authorization: Bearer <token>`.
 */
export async function GET() {
  const mode = process.env.NEXT_PUBLIC_LIVE_MODE === "ws" ? "ws" : "mock";
  const requiresSecret = Boolean(process.env.LIVE_BRIDGE_SECRET?.trim());

  return Response.json({
    ok: true,
    mode,
    requiresSecret,
    authHeaders: requiresSecret ? ["x-live-secret", "Authorization: Bearer <token>"] : [],
    supportedCommands: [
      "!leo",
      "!capricornio",
      "!geminis",
      "!piscis",
      "!clima solar",
      "!clima bruma",
      "!clima aurora",
      "!clima despejado",
    ],
    supportedGifts: ["rosa", "corazon", "galaxia"],
    examplePayload: {
      event: "chat",
      data: { nickname: "Invitado", comment: "!leo" },
    },
  });
}

export async function POST(request: Request) {
  if (!isAuthorizedLiveRequest(request.headers, process.env.LIVE_BRIDGE_SECRET)) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const normalized = normalizeIncomingPayload(body);
  if (!normalized) {
    return Response.json(
      {
        ok: false,
        error: "Evento no reconocido. Usa comandos !signo, !clima o regalos rosa/corazon/galaxia.",
      },
      { status: 422 }
    );
  }

  return Response.json({
    ok: true,
    event: normalized,
  });
}
