// The studio runs on Lagos time.
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' })
export const todayLagos = () => fmt.format(new Date())
