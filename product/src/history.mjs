/**
 * @template T
 * @param {T} initial
 * @param {number} [limit]
 */
export function createHistory(initial, limit = 20) {
  let current = initial;
  /** @type {T[]} */
  const previous = [];
  /** @type {T[]} */
  const later = [];
  return {
    get current(){return current;},
    get canUndo(){return previous.length>0;},
    get canRedo(){return later.length>0;},
    /** @param {T} value */
    commit(value){
      if(previous.length===limit) previous.shift();
      previous.push(current);
      current=value;
      later.length=0;
    },
    /** Replace the current entry (a re-adjusted last edit) without adding an undo step. @param {T} value */
    replace(value){current=value;later.length=0;},
    undo(){if(previous.length){later.push(current);current=previous.splice(-1,1)[0];}},
    redo(){if(later.length){previous.push(current);current=later.splice(-1,1)[0];}}
  };
}
