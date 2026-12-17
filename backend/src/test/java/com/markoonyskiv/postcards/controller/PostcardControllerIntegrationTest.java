package com.markoonyskiv.postcards.controller;

import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import tools.jackson.databind.ObjectMapper;
import com.markoonyskiv.postcards.dto.PostcardRequest;
import com.markoonyskiv.postcards.model.Postcard;
import com.markoonyskiv.postcards.model.PostcardColor;
import com.markoonyskiv.postcards.repository.PostcardRepository;
import com.markoonyskiv.postcards.security.JwtService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PostcardControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PostcardRepository postcardRepository;

    @Autowired
    private JwtService jwtService;

    private String authHeader() {
        return "Bearer " + jwtService.generateToken("admin1@example.com");
    }

    private Postcard saveSamplePostcard() {
        Postcard postcard = new Postcard(
                "Greetings from Lviv",
                1932,
                "Unknown",
                "A hand-tinted view of the old town square.",
                PostcardColor.COLOR,
                "Lviv, Ukraine",
                "https://example.com/front.jpg");
        return postcardRepository.saveAndFlush(postcard);
    }

    private PostcardRequest validRequest() {
        return new PostcardRequest(
                "Greetings from Odesa",
                1928,
                "Unknown",
                "A view of the opera house.",
                PostcardColor.BLACK_AND_WHITE,
                "Odesa, Ukraine",
                "https://example.com/odesa-front.jpg");
    }

    @Test
    void createPostcard_returns201WithCreatedResource() throws Exception {
        PostcardRequest request = validRequest();

        mockMvc.perform(post("/api/postcards")
                        .header(HttpHeaders.AUTHORIZATION, authHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(notNullValue()))
                .andExpect(jsonPath("$.title").value("Greetings from Odesa"))
                .andExpect(jsonPath("$.color").value("BLACK_AND_WHITE"));
    }

    @Test
    void createPostcard_missingRequiredFields_returns400() throws Exception {
        String invalidJson = """
                {"year": 1928}
                """;

        mockMvc.perform(post("/api/postcards")
                        .header(HttpHeaders.AUTHORIZATION, authHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidJson))
                .andExpect(status().isBadRequest());
    }

    @Test
    void getPostcard_existing_returns200WithDetails() throws Exception {
        Postcard saved = saveSamplePostcard();

        mockMvc.perform(get("/api/postcards/{id}", saved.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId().toString()))
                .andExpect(jsonPath("$.title").value("Greetings from Lviv"))
                .andExpect(jsonPath("$.author").value("Unknown"))
                .andExpect(jsonPath("$.frontImageUrl").value("https://example.com/front.jpg"));
    }

    @Test
    void getPostcard_missing_returns404() throws Exception {
        mockMvc.perform(get("/api/postcards/{id}", UUID.randomUUID()))
                .andExpect(status().isNotFound());
    }

    @Test
    void getPostcard_malformedId_returns400NotUnauthorized() throws Exception {
        // Regression test: a non-UUID id fails argument binding inside the
        // controller (after the public GET rule already let the request
        // through), which triggers Boot's internal /error forward. Unless
        // /error is itself permitted, Spring Security re-evaluates that
        // forward as a fresh anonymous request against anyRequest()
        // .authenticated() and masks the real 400 with a 401.
        mockMvc.perform(get("/api/postcards/not-a-uuid"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listPostcards_returnsPageOfSummaries() throws Exception {
        saveSamplePostcard();

        mockMvc.perform(get("/api/postcards"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
    }

    @Test
    void listPostcards_allowedSize_isUsed() throws Exception {
        mockMvc.perform(get("/api/postcards").param("size", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.size").value(50));
    }

    @Test
    void listPostcards_sizeAbove200_isCappedAt200() throws Exception {
        mockMvc.perform(get("/api/postcards").param("size", "1000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.size").value(200));
    }

    @Test
    void searchPostcards_sizeAbove200_isCappedAt200() throws Exception {
        mockMvc.perform(get("/api/postcards/search").param("q", "lviv").param("size", "1000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.size").value(200));
    }

    @Test
    void updatePostcard_existing_returns200AndUpdates() throws Exception {
        Postcard saved = saveSamplePostcard();
        PostcardRequest request = validRequest();

        mockMvc.perform(put("/api/postcards/{id}", saved.getId())
                        .header(HttpHeaders.AUTHORIZATION, authHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId().toString()))
                .andExpect(jsonPath("$.title").value("Greetings from Odesa"))
                .andExpect(jsonPath("$.color").value("BLACK_AND_WHITE"));
    }

    @Test
    void updatePostcard_missing_returns404() throws Exception {
        mockMvc.perform(put("/api/postcards/{id}", UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, authHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validRequest())))
                .andExpect(status().isNotFound());
    }

    @Test
    void deletePostcard_existing_returns204() throws Exception {
        Postcard saved = saveSamplePostcard();

        mockMvc.perform(delete("/api/postcards/{id}", saved.getId())
                        .header(HttpHeaders.AUTHORIZATION, authHeader()))
                .andExpect(status().isNoContent());
    }

    @Test
    void deletePostcard_missing_returns404() throws Exception {
        mockMvc.perform(delete("/api/postcards/{id}", UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, authHeader()))
                .andExpect(status().isNotFound());
    }
}
