export type User = {
  id: string;
  email: string;
  role: "ADMIN" | "USER";
};
export type PermissionSet = {
  canRead: boolean;
  canWrite: boolean;
  canUpdate: boolean;
};
export type Version = {
  version: number;
  mimeType: string;
  size: number;
  createdAt: string;
  createdBy: {
    email: string;
  };
};
export type CloudFile = {
  id: string;
  name: string;
  currentVersion: number;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    email: string;
  };
  latestVersion: Version | null;
  permissions: PermissionSet;
};
export type UploadIntent = {
  fileId: string;
  version: number;
  uploadUrl: string;
  uploadFields: Record<string, string>;
};
export type AuditEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
  actor: {
    email: string;
  } | null;
  details: unknown;
};
export type Page = "dashboard" | "files" | "admin";
