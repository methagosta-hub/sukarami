const REQUIRED_PARTY_IDENTITY_TOKENS = ["nama_lengkap", "nik"] as const;

export function hasDuplicatedGenericPartyIdentity(source: string) {
  return REQUIRED_PARTY_IDENTITY_TOKENS.some((token) => {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp("\\{\\{\\s*" + escaped + "\\s*\\}\\}", "gi");
    return [...source.matchAll(pattern)].length > 1;
  });
}

export function isDeathService(label: string) {
  return /kematian|474[.]3/i.test(label);
}
