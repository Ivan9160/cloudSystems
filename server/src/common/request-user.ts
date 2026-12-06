export type RequestUser = {
  id: string;
  email: string;
  role: "ADMIN" | "USER";
  sessionId: string;
};
