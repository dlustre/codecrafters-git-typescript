// Similar to Bob Nystrom's consume function in Crafting Interpreters.
export function consume(content: string, token: string) {
  if (!content.startsWith(token)) {
    throw new Error(`Content did not start with '${token}'.`);
  }

  return content.slice(token.length);
}
