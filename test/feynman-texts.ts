// The texts the Feynman picture fixture draws besides the seven starters: every particle and its antiparticle, the
// labelled and crossed cases, a ringed vertex, a loop on one vertex, a piece on a ring, three lines between two
// vertices, a placed vertex, and texts that draw nothing.
type Particle = { id: string };
const legs = (o1: string, o2: string) => `x\ne in -> a 1\ne a -> out ${o1}\ne in -> b 2\ne b -> out ${o2}\nphoton a -> b`;
export const TEXTS = (particles: Particle[]) => [
  ...particles.map((p) => ({ id: `particle-${p.id}`, text: `${p.id} and its antiparticle\n${p.id} in -> a\n~${p.id} a -> out\nphoton a -> out` })),
  { id: "labels-plain", text: legs("1", "2") },
  { id: "labels-crossed", text: legs("2", "1") },
  { id: "labels-words", text: "x\ne in -> a p\ne a -> out p′\nphoton in -> a k" },
  { id: "ringed", text: '<b>"x"\ne in -> a\ne a -> out\ngluon a -> out' },
  { id: "muon-decay", text: "x\nmu in -> a\nnu_mu a -> out\nW- a -> out" },
  { id: "adrift", text: "x\ne a -> b\n~e a -> b\nphoton a -> b" },
  { id: "self-loop", text: "x\ne in -> a\ne a -> out\nphoton a -> a" },
  { id: "three-between", text: "x\ne in -> a\ne b -> out\nphoton a -> b\nZ a -> b\nH a -> b" },
  { id: "placed", text: "x\ne in -> a\ne a -> out\nphoton a -> out\nat a 30 40" },
  { id: "unread", text: "x\nfoo in -> a" },
  { id: "empty", text: "" },
];
