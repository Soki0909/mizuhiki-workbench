const deviceName=/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³])(?: *\.|$)/iu;

export function exportFilename(title,suffix){
  const portable=title.normalize("NFC")
    .replace(/[<>:"/\\|?*\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu," ")
    .replace(/\s+/gu," ").replace(/^[. ]+|[. ]+$/gu,"");
  // Leave space for the extension and the memo label on UTF-8 file systems.
  const stem=[...portable].slice(0,55).join("").replace(/[. ]+$/u,"")||"ユイゾメ";
  return (deviceName.test(stem)?"ユイゾメ-"+stem:stem)+suffix;
}
