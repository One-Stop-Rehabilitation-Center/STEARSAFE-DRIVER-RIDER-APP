# STEARSafe server + website for Google Cloud Run.
# Deploy: gcloud run deploy remix-remix-s-t-e-a-r-s-afe --source . --region us-west1
FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
# Builds the website using the public VITE_* values in .env.production
RUN npm run build
ENV NODE_ENV=production
CMD ["node", "server.ts"]
