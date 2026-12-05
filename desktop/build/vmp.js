/* Netflix, Prime Video, Disney+… only play in an app whose Widevine player is signed ("VMP") by castLabs.
   electron-builder runs this right after packing the app: with a castLabs EVS account (free; GitHub secrets
   EVS_ACCOUNT / EVS_PASSWD) the app is signed; without one the app still builds and works, just without those services. */
const { execSync } = require("child_process");
exports.default = async function (ctx) {
  if (!process.env.EVS_ACCOUNT) { console.log("VMP signing skipped: no castLabs EVS account set (Netflix / Prime need it)"); return; }
  const py = process.platform === "win32" ? "python" : "python3";
  execSync(py + ' -m castlabs_evs.vmp sign-pkg "' + ctx.appOutDir + '"', { stdio: "inherit" });
};
