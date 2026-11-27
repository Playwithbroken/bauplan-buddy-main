// All values here are server-validated decimal strings. Never round document
// prices through Number: large values can lose cents or fourth decimals.
export const documentAmount = (value: string, minimumPlaces = 2) => {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) throw new Error('Invalid document decimal');
  const whole = match[1].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const fraction = (match[2] || '').replace(/0+$/, '').padEnd(minimumPlaces, '0');
  return `${whole}${fraction ? `,${fraction}` : ''}`;
};
