// 같은 확정 결과가 여러 이벤트에 다시 와도 한 번만 붙입니다.
// 중간 결과는 별도로 보여 주고 확정되기 전에는 저장하지 않습니다.
export function collectSpeech(results, delivered) {
  const final = []
  const interim = []
  for (let i = 0; i < results.length; i += 1) {
    const result = results[i]
    const text = result[0]?.transcript?.trim() ?? ''
    if (result.isFinal) {
      if (!delivered.has(i)) {
        if (text) final.push(text)
        delivered.add(i)
      }
    } else if (text) interim.push(text)
  }
  return { finalText: final.join(' '), interimText: interim.join(' ') }
}
