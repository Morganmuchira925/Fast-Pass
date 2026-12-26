import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

export const getPassSecret = () => required("PASS_SIGNING_SECRET");
export const getAuthSecret = () => required("AUTH_SECRET");
