# НОЧНОЙ КОД // UPLINK — образовательная игра-симулятор информатики и хакинга (10–11 кл.).
# 100% статика (Zero-CDN, 152-ФЗ): вся логика и py-mini.js выполняются в браузере ученика.
FROM nginx:alpine

RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/
COPY game/ /usr/share/nginx/html/

EXPOSE 80
