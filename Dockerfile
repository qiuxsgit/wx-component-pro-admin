# syntax=docker/dockerfile:1
# wx-component-pro-admin 镜像：构建静态产物，交给 nginx 托管并同源反代到服务端。
FROM node:20.19-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
ENV API_UPSTREAM=http://server:8080
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 80
