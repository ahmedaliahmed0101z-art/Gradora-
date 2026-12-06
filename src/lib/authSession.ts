let memoryAuthToken: string | null = null;

export function setMemoryAuthToken(token: string | null) {
  memoryAuthToken = token;
}

export function getMemoryAuthToken(): string | null {
  return memoryAuthToken;
}

export function hasMemoryAuthToken(): boolean {
  return Boolean(memoryAuthToken);
}
