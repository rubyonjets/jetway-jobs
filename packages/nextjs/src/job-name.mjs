const jobNamePattern = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/;

export function jobClassName(name) {
  if (typeof name !== "string" || name.length > 64 || !jobNamePattern.test(name)) {
    throw new TypeError("Use a job filename up to 64 characters with lowercase letters, digits, hyphens, or underscores");
  }

  const className = name.split(/[-_]/).map((part) => part[0].toUpperCase() + part.slice(1)).join("");
  return `${className}Job`;
}
