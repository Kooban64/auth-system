import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import tar from "tar";
import { z } from "zod";

const mkdir = promisify(fs.mkdir);
const readDir = promisify(fs.readdir);
const stat = promisify(fs.stat);

const optionsSchema = z.object({
  input: z.string(),
  output: z.string(),
  name: z.string()
});

export const bundlePolicies = async (input: string, output: string, name: string): Promise<void> => {
  const parsed = optionsSchema.parse({ input, output, name });
  const source = path.resolve(parsed.input);
  const destination = path.resolve(parsed.output);

  if (!fs.existsSync(source)) {
    throw new Error(`Policy directory not found: ${source}`);
  }

  await mkdir(destination, { recursive: true });

  const files = await readDir(source);
  const filtered = await Promise.all(
    files.map(async (file) => {
      const candidate = path.join(source, file);
      const stats = await stat(candidate);
      return stats.isFile() && file.endsWith(".rego") ? candidate : null;
    })
  );

  const bundleName = `${parsed.name}-${Date.now()}.tar.gz`;
  const bundlePath = path.join(destination, bundleName);

  await tar.create(
    {
      gzip: true,
      file: bundlePath,
      cwd: source
    },
    filtered.filter(Boolean) as string[]
  );

  console.log(`OPA bundle created at ${bundlePath}`);
};
