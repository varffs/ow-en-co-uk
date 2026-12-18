<?php
defined('ABSPATH') || exit;

/** The shop (the Cloudflare Worker) signs in as a user with this role: it may mark cushions sold, nothing else. */
function owen_add_roles(): void {
    add_role('owen_shop', 'Ow. En. shop', ['read' => true, 'owen_mark_sold' => true]);
    get_role('administrator')?->add_cap('owen_mark_sold');
}
