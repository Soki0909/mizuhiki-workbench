// The three grounds a work can lie on. Both screens keep the same choice.
export const groundNames={mist:"染め",plain:"白",night:"漆"};
export function showGround(ground){
  document.documentElement.dataset.ground=ground;
  document.querySelector('meta[name="theme-color"]').content={mist:"#eef1f5",plain:"#f8f8f8",night:"#14161f"}[ground];
}
