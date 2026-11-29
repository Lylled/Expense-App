// Native: RN's own Alert.alert (used via @/lib/alert) already shows a real
// system dialog, so there's nothing for this to render. See
// alert-host.web.tsx for the web counterpart.
export function AlertHost() {
  return null;
}
