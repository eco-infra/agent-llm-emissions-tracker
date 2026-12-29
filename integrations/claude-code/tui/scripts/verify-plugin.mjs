import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const defaultTarget = resolve(__dirname, "..", "dist-plugin")
const targetDir = resolve(process.argv[2] ?? defaultTarget)

if (!existsSync(targetDir)) {
  console.error(`Plugin directory does not exist: ${targetDir}`)
  process.exit(1)
}

const escapingSymlinks = []
const nonBuiltinImports = []
const externalImportPattern =
  /(?:^|\n)\s*(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/g

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry)
    const stat = lstatSync(fullPath)

    if (stat.isSymbolicLink()) {
      const linkTarget = readlinkSync(fullPath)
      const resolvedTarget = resolve(dirname(fullPath), linkTarget)
      const rel = relative(targetDir, resolvedTarget)
      if (rel.startsWith("..") || rel === "") {
        escapingSymlinks.push({ path: relative(targetDir, fullPath), target: linkTarget })
      }
      continue
    }

    if (stat.isDirectory()) {
      walk(fullPath)
      continue
    }

    if (fullPath.endsWith(".js")) {
      const content = readFileSync(fullPath, "utf8")
      for (const match of content.matchAll(externalImportPattern)) {
        const specifier = match[1]
        if (
          specifier &&
          !specifier.startsWith("node:") &&
          !specifier.startsWith("./") &&
          !specifier.startsWith("../")
        ) {
          nonBuiltinImports.push(`${relative(targetDir, fullPath)} -> ${specifier}`)
        }
      }
    }
  }
}

walk(targetDir)

for (const requiredFile of [
  ".claude-plugin/plugin.json",
  "hooks/hooks.json",
  "skills/emissions/SKILL.md",
  "dist/data/models.json",
]) {
  if (!existsSync(join(targetDir, requiredFile))) {
    console.error(`Missing required plugin file: ${requiredFile}`)
    process.exit(1)
  }
}

if (escapingSymlinks.length > 0) {
  console.error("Found symlinks escaping plugin root:")
  for (const item of escapingSymlinks) {
    console.error(`  - ${item.path} -> ${item.target}`)
  }
  process.exit(1)
}

if (nonBuiltinImports.length > 0) {
  console.error("Found unbundled non-builtin imports in JS output:")
  for (const item of nonBuiltinImports) {
    console.error(`  - ${item}`)
  }
  process.exit(1)
}

console.log(`Verified clean self-contained plugin at ${targetDir} (0 escaping symlinks).`)
