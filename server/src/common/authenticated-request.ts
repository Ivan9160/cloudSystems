import type { Request } from "express";
import type { RequestUser } from "./request-user.js";

export type AuthenticatedRequest = Request & { user: RequestUser };
