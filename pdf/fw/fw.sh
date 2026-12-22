#!/bin/sh
# Firewall für den Netz-Namespace des CollabHub-PDF-Diensts.
# Eingehend: nur PEER (CollabHub) auf LISTEN_PORT. Ausgehend: nur PEER:PEER_PORT und Loopback
# (Dockers DNS 127.0.0.11). Alles andere, auch Internet und IPv6, wird verworfen.
# Die Adresse von PEER ändert sich bei jedem Deploy von CollabHub, deshalb wird sie regelmäßig neu aufgelöst.
set -eu
PEER="${PEER_HOST:-collabhub-web}"
PEER_PORT="${PEER_PORT:-3000}"
LISTEN_PORT="${LISTEN_PORT:-7406}"

for t in iptables ip6tables; do
  $t -P INPUT DROP
  $t -P OUTPUT DROP
  $t -P FORWARD DROP
  $t -F INPUT
  $t -F OUTPUT
  $t -F FORWARD
  $t -A INPUT -i lo -j ACCEPT
  $t -A OUTPUT -o lo -j ACCEPT
  $t -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  $t -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
done
iptables -N PEER_IN 2>/dev/null || iptables -F PEER_IN
iptables -N PEER_OUT 2>/dev/null || iptables -F PEER_OUT
iptables -A INPUT -p tcp --dport "$LISTEN_PORT" -m conntrack --ctstate NEW -j PEER_IN
iptables -A OUTPUT -p tcp --dport "$PEER_PORT" -m conntrack --ctstate NEW -j PEER_OUT
touch /run/fw.ready
echo "fw: Grundregeln aktiv (alles zu ausser Loopback)"

trap 'exit 0' TERM INT
cur=""
while :; do
  ips="$(getent ahostsv4 "$PEER" 2>/dev/null | awk '{print $1}' | sort -u | tr '\n' ' ' || true)"
  if [ -n "$ips" ] && [ "$ips" != "$cur" ]; then
    iptables -F PEER_IN
    iptables -F PEER_OUT
    for ip in $ips; do
      iptables -A PEER_IN -s "$ip" -j ACCEPT
      iptables -A PEER_OUT -d "$ip" -j ACCEPT
    done
    echo "fw: $PEER -> $ips"
    cur="$ips"
  fi
  sleep 15 &
  wait $!
done
