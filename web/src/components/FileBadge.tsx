import type { CloudFile } from "../types";
import { fileExtension, fileKind } from "../utils/files";
import { Icon } from "./Icon";
export function FileBadge({ file }: {
  file: CloudFile;
}) {
  const kind = fileKind(file);
  return <span className={`file-badge ${kind}`}>
    <Icon name={kind === "image" ? "image" : "file"} size={23} />
    <small>
      {fileExtension(file.name).slice(0, 5)}
    </small>
  </span>;
}
