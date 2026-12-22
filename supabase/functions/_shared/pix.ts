export function generatePixPayload(
  pixKey: string,
  merchantName: string,
  merchantCity: string,
  amount: number,
  txid: string
): string {
  const formatStr = (str: string, maxLen: number) =>
    str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").substring(0, maxLen);

  if (!Number.isFinite(amount) || amount < 0.01 || amount >= 1e10 || amount.toFixed(2).length > 13) throw Error('Valor inválido');
  let formattedKey = pixKey.trim();
  if (/^55[0-9]{11}$/.test(formattedKey)) formattedKey = '+' + formattedKey;
  // Se for celular (11 dígitos sem formatação), adiciona +55
  if (/^[0-9]{11}$/.test(formattedKey)) {
    formattedKey = '+55' + formattedKey;
  }

  const tlv = (id: string, value: string) => {
    if (value.length > 99 || /[^ -~]/.test(value)) throw Error('Campo Pix inválido');
    const len = value.length.toString().padStart(2, '0');
    return `${id}${len}${value}`;
  };

  const payloadKey = tlv('00', 'BR.GOV.BCB.PIX') + tlv('01', formattedKey);

  const payload = [
    tlv('00', '01'),
    tlv('26', payloadKey),
    tlv('52', '0000'),
    tlv('53', '986'),
    tlv('54', amount.toFixed(2)),
    tlv('58', 'BR'),
    tlv('59', formatStr(merchantName, 25)),
    tlv('60', formatStr(merchantCity, 15)),
    tlv('62', tlv('05', formatStr(txid, 25).replace(/[^a-zA-Z0-9]/g, '') || '***')),
    '6304'
  ].join('');

  let crc = 0xFFFF;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) crc = (crc << 1) ^ 0x1021;
      else crc = crc << 1;
    }
  }
  const crcHex = (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');

  return payload + crcHex;
}
