export async function resolve(name, ctx, next) {
  if (name === "@vercel/blob")
    return {
      url: new URL("./blob-mock.js", import.meta.url).href,
      shortCircuit: true,
    };
  return next(name, ctx);
}
