FROM nginx:stable-alpine
COPY default.conf /etc/nginx/conf.d/default.conf
COPY index.html icon.svg /srv/chessprint/
RUN gzip -9k /srv/chessprint/index.html
EXPOSE 8080
