FROM node:20-bullseye

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .

ENV EXPO_NO_TELEMETRY=1 \
    CI=1

EXPOSE 19000 19001 19002 19006 8081

CMD ["npx", "expo", "start", "--web", "--host", "lan"]
