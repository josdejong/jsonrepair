// UTF-16 code units that start a surrogate pair.

/** First high surrogate. A chunk must include the low surrogate that follows it. */
export const codeHighSurrogateStart = 0xd800

/** Last high surrogate. Low surrogates start at the next code unit. */
export const codeHighSurrogateEnd = 0xdbff
