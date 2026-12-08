package com.waretwin.api;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class CorsConfig {
    @Bean
    public WebMvcConfigurer cors() {
        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping("/api/**")
                        .allowedOriginPatterns("http://localhost:*", "http://192.168.*:*", "http://172.*:*", "http://10.*:*", "https://*.vercel.app", "https://*.trycloudflare.com", "https://*.sslip.io")
                        .allowedMethods("GET", "POST", "PUT", "DELETE");
            }
        };
    }
}
