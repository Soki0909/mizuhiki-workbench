// いまの季節。節気は太陽の黄経から求める（日本時間の暦と境目が1日ずれることがある）。
const terms="春分 清明 穀雨 立夏 小満 芒種 夏至 小暑 大暑 立秋 処暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒 立春 雨水 啓蟄".split(" ");
export function solarTerm(date){
  const days=(date-Date.UTC(2000,0,1,12))/864e5, rad=Math.PI/180;
  const anomaly=(357.529+.98560028*days)*rad, longitude=280.459+.98564736*days+1.915*Math.sin(anomaly)+.02*Math.sin(2*anomaly);
  return terms[Math.floor((((longitude%360)+360)%360)/15)];
}
/** The set shown first at this time of year. This app's own choice: from December it looks ahead to spring. */
export function seasonOf(date){
  const month=date.getMonth()+1;
  return month>=10&&month<=11?"秋冬":month>=4&&month<=9?"夏":"春";
}
/** What a first visitor finds already tied. */
export const openingPairing=date=>["雪の下","雪の下","雪の下","花橘","藤","菖蒲","杜若","杜若","杜若","櫨紅葉","青紅葉","雪の下"][date.getMonth()];
