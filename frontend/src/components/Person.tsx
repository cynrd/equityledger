import { directory } from "../directory";
import { shortHash } from "../units";

/** A person's name with their short key under it, or only the key when the directory has no name. */
export function Person({ keyHash }: { keyHash: string }) {
  const name = directory.nameOf(keyHash);
  return name === null ? (
    <code title={keyHash}>{shortHash(keyHash)}</code>
  ) : (
    <span className="person">
      <span>{name}</span>
      <code className="muted" title={keyHash}>{shortHash(keyHash)}</code>
    </span>
  );
}

/** A person in plain text: "Ana (8b43a61d...7112)", or the short key. */
export function personText(keyHash: string): string {
  const name = directory.nameOf(keyHash);
  return name === null ? shortHash(keyHash) : `${name} (${shortHash(keyHash)})`;
}
