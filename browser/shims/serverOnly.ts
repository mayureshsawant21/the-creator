/** Browser edition: server-only modules (file storage, the Claude SDK) are never constructed here. */
export class FileUniverseRepository {
  constructor() {
    throw new Error("File storage is not available in the browser edition.");
  }
}
export class ClaudeInterpreter {
  constructor() {
    throw new Error("The Claude assistant needs the server edition.");
  }
}
const path = { join: (...parts: string[]) => parts.join("/") };
export default path;
