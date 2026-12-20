export async function getHealth(): Promise<string> {
  const res = await fetch("/api/v1/health");
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  return data.status as string;
}
