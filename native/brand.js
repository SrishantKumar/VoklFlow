// Apply Windows metadata and icons even when cross-building without Wine.
const fs = require('fs');
const R = require('resedit');
const pkg = require('../package.json');
module.exports = async ({electronPlatformName, appOutDir}) => {
  if (electronPlatformName === 'darwin') {
    const run = require('child_process').execFileSync;
    const app = appOutDir+'/VolkFlow.app';
    run('codesign',['--force','--sign','-',app+'/Contents/Resources/native/keys.node']);
    run('codesign',['--force','--deep','--sign','-',app]);
    run('codesign',['--verify','--deep','--strict',app]);
    return;
  }
  if (electronPlatformName !== 'win32') return;
  const file = appOutDir + '/VolkFlow.exe';
  const exe = R.NtExecutable.from(fs.readFileSync(file), {ignoreCert:true});
  const res = R.NtExecutableResource.from(exe);
  const icons = R.Data.IconFile.from(fs.readFileSync('build/icon.ico')).icons.map(i=>i.data);
  for (const group of R.Resource.IconGroupEntry.fromEntries(res.entries)) {
    R.Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,icons);
  }
  const [info] = R.Resource.VersionInfo.fromEntries(res.entries);
  info.setFileVersion(pkg.version);
  info.setProductVersion(pkg.version);
  for (const lang of info.getAllLanguagesForStringValues()) {
    info.setStringValues(lang, {CompanyName:pkg.author, ProductName:pkg.productName,
      FileDescription:pkg.productName, InternalName:pkg.productName,
      OriginalFilename:'VolkFlow.exe', LegalCopyright:pkg.build.copyright});
  }
  info.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(file,Buffer.from(exe.generate()));
};
