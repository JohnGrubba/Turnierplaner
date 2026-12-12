FROM oven/bun:1

WORKDIR /app
# Sails blocks migrate:'alter' in production env; this self-hosted image
# runs in development env so the schema is auto-created/updated on boot.
# (Blueprints are disabled in all envs; see config/blueprints.js.)
ENV NODE_ENV=development

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile || bun install

COPY . .

EXPOSE 1337
CMD ["bun", "node_modules/sails/bin/sails.js", "lift", "--port=1337", "--migrate=alter"]
