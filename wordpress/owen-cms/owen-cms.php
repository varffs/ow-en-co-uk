<?php
/**
 * Plugin Name: Ow. En. content
 * Description: Cushions, page photos and the home slideshow for the Ow. En. site, which is built from this
 *              WordPress (read at build time only). Adds a read endpoint for the build and a "sold" endpoint
 *              for the shop, and asks GitHub to rebuild the site after edits.
 * Version: 1.0.0
 * Requires PHP: 8.1
 * Requires at least: 6.6
 */

defined('ABSPATH') || exit;

const OWEN_PAGES = ['story', 'contact', 'shop', 'terms', 'privacy'];
/** Photos each page takes; the site places them itself. */
const OWEN_PAGE_PHOTOS = ['story' => 4, 'contact' => 1];

require __DIR__ . '/includes/post-types.php';
require __DIR__ . '/includes/meta.php';
require __DIR__ . '/includes/photo-field.php';
require __DIR__ . '/includes/editor.php';
require __DIR__ . '/includes/validate.php';
require __DIR__ . '/includes/settings.php';
require __DIR__ . '/includes/roles.php';
require __DIR__ . '/includes/rest.php';
require __DIR__ . '/includes/rebuild.php';

register_activation_hook(__FILE__, 'owen_activate');
function owen_activate(): void {
    owen_register_post_types();
    owen_add_roles();
    flush_rewrite_rules();
}
