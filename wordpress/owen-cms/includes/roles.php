<?php
defined('ABSPATH') || exit;

/** The shop (the Cloudflare Worker) signs in as a user with this role: it may mark cushions sold, nothing else. */
function owen_add_roles(): void {
    add_role('owen_shop', 'Ow. En. shop', ['read' => true, 'owen_mark_sold' => true]);
    get_role('administrator')?->add_cap('owen_mark_sold');
    // Cushions: administrators and editors only, not authors or contributors.
    $caps = ['edit_cushions', 'edit_others_cushions', 'edit_published_cushions', 'edit_private_cushions', 'publish_cushions',
        'read_private_cushions', 'delete_cushions', 'delete_others_cushions', 'delete_published_cushions', 'delete_private_cushions'];
    foreach (['administrator', 'editor'] as $role) {
        foreach ($caps as $cap) get_role($role)?->add_cap($cap);
    }
    update_option('owen_roles_version', OWEN_ROLES_VERSION);
}

/** Bump when the roles above change, so sites already running the plugin pick them up. */
const OWEN_ROLES_VERSION = 2;
add_action('init', function () {
    if ((int) get_option('owen_roles_version') !== OWEN_ROLES_VERSION) owen_add_roles();
});
