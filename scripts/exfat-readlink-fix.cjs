// Windows exFAT volumes return EISDIR (-4068) on fs.readlink for regular files
// instead of EINVAL (-4071), which breaks Next.js / Webpack symlink checks.
if (process.platform === "win32") {
  const fs = require("fs");

  function normalizeReadlinkError(err) {
    if (err && err.code === "EISDIR") {
      err.code = "EINVAL";
      err.errno = -4071;
    }
    return err;
  }

  const origReadlinkSync = fs.readlinkSync;
  fs.readlinkSync = function patchedReadlinkSync(...args) {
    try {
      return origReadlinkSync.apply(this, args);
    } catch (err) {
      throw normalizeReadlinkError(err);
    }
  };

  const origReadlink = fs.readlink;
  fs.readlink = function patchedReadlink(...args) {
    const last = args[args.length - 1];
    if (typeof last === "function") {
      const wrappedArgs = args.slice(0, -1);
      wrappedArgs.push((err, linkString) => {
        last(err ? normalizeReadlinkError(err) : null, linkString);
      });
      return origReadlink.apply(this, wrappedArgs);
    }
    return origReadlink.apply(this, args);
  };

  if (fs.promises && typeof fs.promises.readlink === "function") {
    const origPromisesReadlink = fs.promises.readlink.bind(fs.promises);
    fs.promises.readlink = async function patchedPromisesReadlink(...args) {
      try {
        return await origPromisesReadlink(...args);
      } catch (err) {
        throw normalizeReadlinkError(err);
      }
    };
  }
}
