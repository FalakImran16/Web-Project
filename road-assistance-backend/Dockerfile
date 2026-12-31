FROM php:8.2-apache

# Enable mysqli for MySQL and mod_rewrite for clean routing
RUN docker-php-ext-install mysqli && a2enmod rewrite

# Copy backend source into Apache web root
COPY . /var/www/html/

# Ensure storage directory is writable if used
RUN if [ -d /var/www/html/admin/storage ]; then chown -R www-data:www-data /var/www/html/admin/storage; fi

# Hide directory listings by default
RUN printf "Options -Indexes\n" > /var/www/html/.htaccess

# Bind Apache to Render's $PORT (defaults to 80 locally)
CMD sh -c "sed -i \"s/80/\${PORT:-80}/g\" /etc/apache2/ports.conf /etc/apache2/sites-available/000-default.conf && apache2-foreground"
