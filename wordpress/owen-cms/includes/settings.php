<?php
defined('ABSPATH') || exit;

/* Settings > Ow. En.: the home slideshow, and where to send the rebuild signal. */
add_action('admin_menu', function () {
    add_options_page('Ow. En.', 'Ow. En.', 'manage_options', 'owen', 'owen_settings_page');
});

function owen_settings_page(): void {
    if (!current_user_can('manage_options')) return;
    if (isset($_POST['owen_settings_nonce']) && wp_verify_nonce(sanitize_key($_POST['owen_settings_nonce']), 'owen_settings')) {
        update_option('owen_slides', owen_parse_ids(sanitize_text_field(wp_unslash($_POST['owen_slides'] ?? ''))));
        update_option('owen_github_repo', sanitize_text_field(wp_unslash($_POST['owen_github_repo'] ?? '')));
        $token = sanitize_text_field(wp_unslash($_POST['owen_github_token'] ?? ''));
        if ($token !== '') update_option('owen_github_token', $token, false);
        echo '<div class="notice notice-success"><p>Saved. The site will update in a few minutes.</p></div>';
    }
    echo '<div class="wrap"><h1>Ow. En.</h1><form method="post">';
    wp_nonce_field('owen_settings', 'owen_settings_nonce');
    owen_photo_field('owen_slides', (array) get_option('owen_slides', []), 'Home slideshow, in order');
    echo '<h2>Rebuilding the site</h2>';
    printf('<p><label>GitHub repository<br><input type="text" name="owen_github_repo" value="%s" placeholder="owner/name"></label></p>', esc_attr((string) get_option('owen_github_repo', '')));
    printf('<p><label>GitHub token (fine-grained, this repository only, Actions: Read and write)<br><input type="password" name="owen_github_token" value="" placeholder="%s" autocomplete="off"></label></p>', get_option('owen_github_token') ? 'Saved; leave empty to keep' : '');
    submit_button();
    echo '</form></div>';
}
