export function enqueue(
  name: string,
  args?: readonly unknown[],
  options?: { queue?: string },
): Promise<string>;
