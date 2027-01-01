import { handle, type Env } from "../../backend/worker";
export const onRequest = ({ request, env }: { request: Request; env: Env }) =>
  handle(request, env);
