export async function registerUser(email: string, password: string) {
  return { email, status: "pending-implementation" };
}

export async function loginUser(email: string, password: string) {
  return { email, status: "pending-implementation" };
}

export async function refreshSession(refreshToken: string) {
  return { refreshToken, status: "pending-implementation" };
}