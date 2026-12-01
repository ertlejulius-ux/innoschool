FROM node:22-alpine
WORKDIR /dienst
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY dienst.js schluessel.js ./
USER node
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/gesund || exit 1
CMD ["node", "dienst.js"]
