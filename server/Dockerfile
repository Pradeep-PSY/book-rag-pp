# Use Node.js 24 LTS
FROM node:24-bookworm-slim

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci

# Copy application source
COPY . .

# Create upload directory
RUN mkdir -p /app/tmp/uploads \
    && chown -R node:node /app

# Run as non-root user
USER node

EXPOSE 3000

# Default API command; Compose overrides this for worker
CMD ["npm", "run", "start"]