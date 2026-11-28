/**
 * O mesmo telefone escrito de duas maneiras: com e sem indicativo («+351 917 225 891» e «917225891»),
 * com «00» ou com o zero à frente. Serve para reconhecer quem compra como a pessoa que se inscreveu,
 * quando o e-mail do pagamento não bate (outro e-mail, ou um erro de escrita).
 */
export function phoneDigits(phone: string | null | undefined) {
  return (phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
}

/** Os últimos algarismos, para procurar candidatos na base antes de comparar com `samePhone`. */
export const PHONE_TAIL = 8;

export function samePhone(a: string | null | undefined, b: string | null | undefined) {
  const x = phoneDigits(a);
  const y = phoneDigits(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  // Um número curto demais bateria com o fim de muitos outros.
  return short.length >= PHONE_TAIL && long.endsWith(short);
}
