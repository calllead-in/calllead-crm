// Lets plain Node load the app's files: resolves "@/..." and swaps framework or database modules for stubs.
const root = new URL("../", import.meta.url);
const stub = (name) => new URL(`./stubs/${name}.js`, import.meta.url).href;
const STUBS = {
  "next/server": stub("next-server"),
  "@/lib/supabaseServer": stub("supabaseServer"),
  "@/lib/accessControl": stub("accessControl"),
  "@/lib/securityLog": stub("securityLog"),
  "@/lib/validate": stub("validate"),
  "@/lib/callClassification": stub("callClassification"),
};

export async function resolve(specifier, context, next) {
  if (STUBS[specifier]) return { url: STUBS[specifier], shortCircuit: true };
  if (specifier.startsWith("@/")) return { url: new URL(`${specifier.slice(2)}.js`, root).href, shortCircuit: true };
  if (specifier === "./lib/log") return { url: new URL("lib/log.js", root).href, shortCircuit: true };
  return next(specifier, context);
}

export async function load(url, context, next) {
  const appFile = url.startsWith(root.href) && url.endsWith(".js") && !url.includes("/node_modules/");
  return next(url, appFile ? { ...context, format: "module" } : context);
}
