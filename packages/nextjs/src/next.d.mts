import type { NextConfig } from "next";

type Configure = (
  phase: string,
  context: { defaultConfig: NextConfig },
) => NextConfig | Promise<NextConfig>;

export function withJetwayJobs(config?: NextConfig | Configure): Configure;
