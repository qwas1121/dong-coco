// 오르골: 브라우저에서 바로 만드는 잔잔한 소리. 곡은 새로 지은 짧은 가락을 되풀이한다
// 음 번호는 C장조 기준 반음 수 (0 = C5), null 은 쉼
const TUNE = [7, 4, 0, 4, 9, 7, null, 4, 5, 4, 2, 0, 2, 4, null, null, 7, 4, 0, 4, 12, 11, 9, 7, 5, 4, 2, 4, 0, null, null, null]
const BEAT = 0.42 // 초
// 캐럴: 징글벨 후렴 (작자 미상 전래, 저작권 만료)
const CAROL = [4, 4, 4, null, 4, 4, 4, null, 4, 7, 0, 2, 4, null, null, null, 5, 5, 5, 5, 5, 4, 4, 4, 4, 2, 2, 4, 2, null, 7, null]


export function musicBox(song) {
  const [tune, beat] = song === 'carol' ? [CAROL, 0.26] : [TUNE, BEAT]
  let ctx, timer, next = 0, i = 0
  function note(semi, at) {
    const f = 523.25 * 2 ** (semi / 12)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.16, at + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.6)
    g.connect(ctx.destination)
    for (const [mul, vol] of [[1, 1], [2, 0.25], [3.01, 0.08]]) { // 오르골처럼 맑게: 기본음 + 옅은 배음
      const o = ctx.createOscillator(), v = ctx.createGain()
      o.frequency.value = f * mul
      v.gain.value = vol
      o.connect(v).connect(g)
      o.start(at)
      o.stop(at + 1.7)
    }
  }
  return {
    // 눌러서 켜고 끈다. 켜졌으면 true
    toggle() {
      if (timer) { clearInterval(timer); timer = null; return false }
      ctx ||= new AudioContext()
      ctx.resume()
      next = ctx.currentTime + 0.1
      timer = setInterval(() => { // 0.1초마다 조금 앞의 음을 미리 예약한다
        while (next < ctx.currentTime + 0.3) {
          const s = tune[i++ % tune.length]
          if (s != null) note(s, next)
          next += beat
        }
      }, 100)
      return true
    },
  }
}
