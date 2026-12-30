/**
 * Where a script sentence too long for one screen line goes on to the next one.
 * Lines are filled up to a comfortable reading length and end where a reader would pause:
 * never inside a word, and words that only mean something together stay together
 * ("한 번에", "할 수 있습니다", "한다고 합니다").
 */

/** Comfortable line length in letter sizes: about 35 Korean letters with their spaces. */
export const LINE_EM = 27;

/** Splitting words that belong together costs more than any badly filled line. */
const TOGETHER = 5;

const bare = (word: string) => word.replace(/^["'“‘([「『]+|["'”’)\]」』.,!?…:;]+$/g, "");

/** The last syllable ends in ㄴ or ㄹ, as in 본, 할, 있는: it describes what follows. */
const describes = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && (code % 28 === 4 || code % 28 === 8);
};

const PARTICLE = "(?:은|는|이|가|을|를|에|에서|에는|에도|도|만|의|로|으로|과|와|부터|까지|마다|이나|밖에|입니다|이에요|예요|이다|이고|이며|인|일|인데|이라|이라고|이라는|이라도)?";
/** Words that lean on the next one: 한 번에, 이 방법, 더 빨리. */
const LEANS_ON_NEXT =
  /^(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇|여러|첫|새|각|온|전|총|약|단|이|그|저|제|내|우리|모든|어떤|어느|무슨|이런|그런|저런|다른|안|못|잘|다|더|덜|가장|제일|매우|아주|너무|꽤|훨씬|바로|\d[\d,.]*)$/;
/** Nouns that can't stand alone after a describing word: 본 적은, 할 수, 있을 겁니다. */
const BOUND_NOUN = new RegExp(
  `^(?:(?:것|거|수|때|적|줄|뿐|만큼|대로|채|데|바|지|리|듯|듯이|점|편|셈|김|후|뒤|다음|동안|순간|경우|정도)${PARTICLE}|게|건|걸|거예요|거에요|거죠|겁니다|겁니까|것처럼|것보다|수록|때문.*|듯한|듯합니다)$`,
);
/** Always read with the word before: 때문에, 대해, 위해, 중에. */
const LEANS_ON_LAST = new RegExp(
  `^(?:(?:때문|덕분|중|등|이상|이하|미만|정도|동안|쪽)${PARTICLE}|대해|대해서|대한|관한|관해|위해|위해서|위한|통해|통해서|통한|따라|따라서|따른|의해|인해|비해|함께|같은|같이|같습니다|같아요)$`,
);
const BEING = /^(?:있|없|않|싶|계시|계십|아니|아닌|아닙)/;
/** What may follow a verb's stem, so that 주민 or 보행자 isn't taken for 주다 or 보다. */
const VERBAL = "(?:는|고|며|면|시|신|실|십|셨|세|었|았|어|아|지|기|려|게|니|던|도록|겠|자|죠|네|여|요|다)";
const HELPING = new RegExp(
  `^(?:(?:주|드리|보|버리|가|오|나가|놓|두|내|지)${VERBAL}|(?:준|줄|본|볼|간|갈|온|올|둔|둘|낸|낼|진|질|드린|드릴|버린|버릴|놓은|놓을)$|(?:준|본|간|온|둔|낸|진)다|(?:줍|드립|봅|버립|갑|나갑|옵|놓습|둡|냅|집)니|줘|줬|드려|드렸|봐|봤|버려|버렸|갔|나갔|와서|와요|왔|뒀|냈|져|졌)`,
);
const DOING = new RegExp(
  `^(?:(?:하|되|보|부르|불리|만들|말하|생각하|느끼)${VERBAL}|(?:한|할|된|될|본|볼|안|말한|생각한|만든|부른)$|(?:한|된|본)다|(?:합|됩|봅|말합|생각합|부릅|불립|느낍|만듭)니|(?:해|돼)(?:$|요|서|야|도|보|주)|했|됐|봤|말했|말씀|생각했|불렀|좋)`,
);
const OWN_WORD = /^(?:하지만|하루|하나|하늘|한국|한편|한번|해외|해결|보통|보고서|가장|가격|오늘|오히려|내용|내일|지금|지역|두|나가)/;

/** Whether two neighbouring words are read as one. */
function belongTogether(left: string, right: string): boolean {
  if (/[.,!?;:…]["'”’)\]」』]*$/.test(left)) return false;
  const a = bare(left);
  const b = bare(right);
  if (!a || !b) return true; // a lone dash or bracket
  if (LEANS_ON_NEXT.test(a) || LEANS_ON_LAST.test(b) || BEING.test(b)) return true;
  if (describes(a) && BOUND_NOUN.test(b)) return true;
  if (OWN_WORD.test(b)) return false;
  if (/(?:다고|라고|냐고|자고|려고|고자|도록|기로|게|야|면|지|것으로|수도)$/.test(a) && DOING.test(b)) return true;
  if (/지$/.test(a) && /^(?:못|말|마)/.test(b)) return true;
  return a.length > 1 && /[아어여해려워져와켜봐내겨]$/.test(a) && HELPING.test(b);
}

/** How awkward it is to end a line between two words; negative where one would pause anyway. */
export function breakCost(left: string, right: string): number {
  if (belongTogether(left, right)) return TOGETHER;
  const a = bare(left);
  // A pause after a clause, but not inside a list: 분홍색, | 녹색 선
  if (/[,;:]["'”’)]*$/.test(left)) return /(?:고|며|면|만|도|서|니|데|자|로|여|지|까|든|게|은|는|[A-Za-z])$/.test(a) ? -0.05 : 0.05;
  if (/^(?:a|an|the|of|to|in|on|at|for|with|and|or|by|from|is|are|my|our|your)$/i.test(a)) return 0.2;
  if (describes(a) && !/(?:은|는|을|를|만|든|[하되으가오보이지리려치기키르러주쓰나내다라]면)$/.test(a)) return 0.15; // 새로운 | 방법
  if (/(?:의|[하되있없않같가오보주쓰나크드들지치키르우추리]는)$/.test(a)) return 0.15; // 처음 가는 | 길
  if (/^(?:처음|다시|자주|미리|직접|서로|항상|이미|아직|정말|조금|많이|빨리|크게|쉽게|새로|저절로|스스로)$/.test(a)) return 0.15; // 처음 | 가는
  // No particle or ending: probably the first half of a name, 노면 | 색깔.
  if (/[가-힣]$/.test(a) && !/[은는이가을를에서도만로와과고며면게지요다니데록해어아여나랑까터]$/.test(a)) return 0.1;
  return 0;
}

/**
 * The words after which a new screen line starts. None when the sentence fits.
 * `widths`: each word's width; `room`: what a line can hold; `target`: how long lines should get.
 */
export function breakLines(words: string[], widths: number[], space: number, room: number, target: number): number[] {
  const n = words.length;
  const start = [0];
  for (let i = 0; i < n; i++) start.push(start[i] + widths[i] + space);
  const width = (from: number, to: number) => start[to] - start[from] - space;
  if (n < 2 || width(0, n) <= room) return [];
  const goal = Math.min(target, room);

  // best[i]: the least awkward way to lay out the words from i on.
  const best: { cost: number; next: number }[] = Array(n + 1);
  best[n] = { cost: 0, next: n };
  for (let i = n - 1; i >= 0; i--) {
    best[i] = { cost: Infinity, next: i + 1 };
    for (let to = i + 1; to <= n; to++) {
      const w = width(i, to);
      if (w > room && to > i + 1) break;
      const off = (w - goal) / goal;
      const fill =
        to === n
          ? 3 * Math.max(0, 0.35 - w / goal) ** 2 + (off > 0 ? 8 * off * off : 0) // no word left alone
          : off * off * (off > 0 ? 8 : 1);
      const cost = fill + (to < n ? breakCost(words[to - 1], words[to]) : 0) + best[to].cost;
      if (cost < best[i].cost) best[i] = { cost, next: to };
    }
  }
  const ends: number[] = [];
  for (let i = best[0].next; i < n; i = best[i].next) ends.push(i - 1);
  return ends;
}
