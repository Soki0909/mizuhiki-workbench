const kinds = [
  ["hair", "髪飾り", /髪飾り|かんざし|カチューシャ|バレッタ|ヘアコーム|Uピン/i,
    "表裏・側面、ピンやコームとの接続、装着時の奥行"],
  ["ear", "耳飾り", /耳飾り|イヤーカフ|イヤリング|ピアス/i,
    "左右それぞれの表裏、揺動する部品、金具への接続"],
  ["fastener", "ブローチ・留め具", /ブローチ|タイピン|brooch/i,
    "留め具の裏面、紐と金具の固定、花などの部品同士の接続"],
  ["ring", "指輪", /リング|指輪/,
    "着用面の経路、指輪台との接続、曲率と内径"],
  ["wrist", "腕飾り", /ブレスレット|バングル/,
    "手首側の経路、曲面の断面、端と留め具"],
  ["neck", "首飾り", /ネックレス/,
    "結びの表裏、首に沿う経路、吊り点と留め具"],
  ["table", "箸置き", /箸置き/,
    "上面・底面・側面、接地と箸を受ける高さ、固定"],
  ["space", "壁掛け・立体作品", /ウォールアート|壁掛け|吊るし飾り|一輪挿し|水引作品/,
    "側面と裏面の経路、支持・吊り点、寸法、部品の接続"]
];

const series = [
  ["Rasen", /^Rasen 0[12] /i],
  ["Double Flowers", /^Double Flowers \/ /],
  ["Swallowtail", /^Swallowtail \/ /],
  ["Sushi", /^Sushi \/ /],
  ["Untitled（2025・番号付き）", /^Untitled No\.\d+ \(2025\)/]
];

export function productCandidate(entry) {
  if (entry.category !== "product") return null;
  const label = entry.label ?? "";
  const [kind, name, , needed] = kinds.find(([, , pattern]) => pattern.test(label)) ??
    ["unknown", "要分類", null, "完成形の写真、制作工程、寸法と固定部"];
  return {kind, name, needed, series: series.find(([, pattern]) => pattern.test(label))?.[0] ?? null};
}
