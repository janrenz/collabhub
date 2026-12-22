# Netz-Wächter für den CollabHub-PDF-Dienst: hält den Netz-Namespace, in dem pdf läuft,
# und lässt per iptables nur die beiden nötigen Wege zu (siehe fw.sh).
FROM alpine:3.21
RUN apk add --no-cache iptables ip6tables
COPY fw.sh /usr/local/bin/fw.sh
RUN chmod 0555 /usr/local/bin/fw.sh
ENTRYPOINT ["/usr/local/bin/fw.sh"]
